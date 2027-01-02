// A control that opens the same thing on hover and on a press is hovered first and then not pressed. Pressed first,
// ramp.com's menu bar was left holding parts of the pressed menu, its first menu then kept no hover state at all and
// the others were recorded over that leftover (2026-12-14). With a mouse the visitor gets there by hovering.
// Usage: node test-acts-hover-first.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;background:#eee}
#m{position:absolute;left:300px;top:10px;width:120px;height:40px}#p{display:none;position:absolute;left:0;top:60px;width:100%;height:240px;background:#2a6;color:#fff}
#p.open{display:block}#q{margin:320px 300px 20px;width:160px;height:50px}#r{display:none;width:400px;height:200px;background:#a42;color:#fff}#r.open{display:block}.gap{height:900px}</style></head>
<body><header><button id="m">Products</button><div id="p">Everything in the product, with enough words here to fill the panel out.</div></header>
<button id="q">More about it</button><div id="r">More words about it, enough of them to count as something that opened.</div><div class="gap"></div>
<script>(function () {
  var m = document.getElementById('m'), p = document.getElementById('p'), q = document.getElementById('q'), r = document.getElementById('r');
  m.addEventListener('mouseenter', function () { p.classList.add('open'); });
  document.querySelector('header').addEventListener('mouseleave', function () { p.classList.remove('open'); });
  m.addEventListener('click', function () { p.classList.toggle('open'); });
  q.addEventListener('click', function () { r.classList.toggle('open'); });
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const acts = await page.evaluate(() => JSON.parse((document.getElementById('preserve-acts-data') || {}).textContent || '[]').map((d) => [d.k, d.t.map((t) => document.querySelector('[data-pv-at="' + t + '"]').id).join()]));
  assert.deepEqual(acts.filter((a) => a[1] === 'm'), [['h', 'm']], 'the menu is kept as a hover only: ' + JSON.stringify([acts, rec]));
  assert.equal(rec.skipped['opens on hover already'], 1, 'its press was left out: ' + JSON.stringify(rec.skipped));
  assert.ok(acts.some((a) => a[0] === 'c' && a[1] === 'q'), 'a control that only listens for presses is still pressed: ' + JSON.stringify([acts, rec]));
  await ctx.close();
  // A button whose hover only brings up a label is pressed all the same, and the copy shows both: the label under the
  // pointer, the panel on a press (Rosie Ray's Search, Shopify, 2027-01-02).
  process.env.PRESERVE_PLATFORM = 'shopify'; const { ACT_SCRIPT } = await import('./build.mjs');
  const LABEL = (own) => `<!doctype html><html><head><style>body{margin:0;font:12px sans-serif}header{height:60px;background:#eee}#s{position:absolute;left:900px;top:10px;width:40px;height:40px}
#tip{${own ? 'display:none;' : ''}position:absolute;left:890px;top:54px;width:60px;height:22px;background:#111;color:#fff}#tip.on{display:block}#find{display:none;position:fixed;right:0;top:0;width:400px;height:800px;background:#2a6}#find.on{display:block}main{height:1500px}</style></head>
<body><header><button id="s" aria-label="Search">S</button>${own ? '<div id="tip">Search</div>' : ''}</header><div id="find">Search the store</div><main>Page</main>
<script>(function () { var s = document.getElementById('s'), t = document.getElementById('tip') || document.createElement('div'), f = document.getElementById('find');
t.id = 'tip'; t.textContent = 'Search'; function hide() { ${own ? "t.classList.remove('on')" : "t.style.visibility = 'hidden'; t.remove()"}; }
s.addEventListener('mouseenter', function () { ${own ? "t.classList.add('on')" : "t.style.visibility = 'visible'; document.body.appendChild(t)"}; }); s.addEventListener('mouseleave', hide);
s.addEventListener('click', function () { hide(); f.classList.add('on'); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') f.classList.remove('on'); }); })();</script></body></html>`;
  for (const [off, own] of [['', true], ['', false], ['pressAfterLabel', true]]) {
    process.env.PRESERVE_OFF = off;
    const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LABEL(own) })); await c2.addInitScript(LISTEN_INIT);
    const q = await c2.newPage(); await q.goto('https://site.test/'); await sleep(400);
    const r2 = await recordInteractions(q, 'desktop'), kinds = r2.states.map((x) => x.k).sort().join('');
    assert.equal(kinds, off ? 'h' : 'ch', `${off || 'label'}: ${JSON.stringify(r2)}`);
    if (!off) {
      const html = (await q.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script>\(function[\s\S]*?<\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
      const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await copy.setContent(html); await sleep(200);
      const on = () => copy.evaluate(() => ['tip', 'find'].map((i) => +!!document.getElementById(i)?.checkVisibility({ visibilityProperty: true })).join(''));
      await copy.mouse.move(920, 30, { steps: 3 }); await sleep(300); assert.equal(await on(), '10', 'the label under the pointer');
      await copy.mouse.click(920, 30); await sleep(300); assert.equal((await on())[1], '1', 'the panel on a press');
      await copy.keyboard.press('Escape'); await copy.mouse.move(300, 500, { steps: 3 }); await sleep(400); assert.equal(await on(), '00', 'both gone again: ' + await on() + ' ' + (await q.evaluate(() => document.getElementById('preserve-acts-data').textContent))); await copy.close();
    }
    await c2.close();
  }
} finally { await browser.close(); }
console.log('acts-hover-first: ok');
