// A header that is pinned to the window once the page has scrolled a little (its script adds a class that says
// "stuck", and the class makes it fixed). The recorder tied that switch to a part inside the header itself; once the
// header was pinned that part moved with the window, the switch came undone, and the copy's header flipped between
// stuck and not stuck at every other step of the scroll (Spence, phone, 2026-12-22). A switch is no longer tied to a
// part inside the element that switches. Usage: node test-scroll-spy-stuck-header.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#wrap{position:relative;height:70px}#wrap.stuck{position:fixed;top:0;left:0;right:0;z-index:5}#bar{position:absolute;top:0;left:0;right:0;height:70px;background:#eee}#logo{width:200px;height:50px;background:#333}
section{height:900px;border-top:1px solid #999}</style></head><body>
<div id="wrap"><div id="bar"><div id="logo"></div></div></div><section>One</section><section>Two</section><section>Three</section>
<script>addEventListener('scroll',function(){document.getElementById('wrap').classList.toggle('stuck',scrollY>10)},{passive:true});</script></body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(SITE); await sleep(300);
  const got = await scrollSpy(page);
  const mark = await page.evaluate(() => document.getElementById('wrap').getAttribute('data-pv-spy'));
  assert.ok(mark, 'the header switch is recorded: ' + JSON.stringify(got));
  const inside = await page.evaluate(() => !!document.querySelector('#wrap [data-pv-spyt]'));
  assert.equal(inside, false, 'the switch is not tied to a part inside the header');
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.getElementById('wrap').classList.remove('stuck'); return '<!doctype html>' + document.documentElement.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(200);
  const seen = [];
  for (const y of [0, 30, 60, 120, 200, 300, 600]) { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(120); seen.push(await copy.evaluate(() => document.getElementById('wrap').classList.contains('stuck'))); }
  assert.deepEqual(seen, [false, true, true, true, true, true, true], 'stuck from where live sticks it, and it stays stuck: ' + seen);
  console.log('scroll spy stuck header: ok');
} finally { await browser.close(); }
