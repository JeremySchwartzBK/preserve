// A theme writes one name on <body> while a visitor scrolls up through the top of the page (and as the page opens),
// takes it off at the first move down, and writes another whenever the page has left the top; its styles hide the
// bar when both are on, which on the site never happens for more than the moment of arriving. The recorder leaves
// the first name out of the switch as the direction's own, and the page, saved back at the top, kept it: the copy's
// bar slid out of the window as soon as the page was scrolled, where the live bar stays (Girlfriend, Shopify working
// set, 2026-12-23). The part is now noted to be saved without such a name where its going changes nothing at the
// top. Usage: node test-scroll-spy-top-only-name.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');

const SITE = (seen, moving) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#bar{height:60px;background:#fff;border-bottom:1px solid #333}.scrolled #bar{position:fixed;top:0;left:0;right:0}
.peek.scrolled #bar{transform:translateY(-100%)}${seen ? '.peek #bar{background:#fc0}' : ''}
main div{height:900px;border-top:1px solid #999}footer{height:400px}${moving ? '@keyframes g{to{transform:translateX(300px)}}#strip{width:80px;height:30px;background:#09c;animation:g 3s linear infinite}#q{transition:opacity .2s}' : ''}</style></head><body class="shop peek">
<div id="bar"><b>Shop</b> <a href="/all">All</a></div>
${moving ? '<i id="strip" style="display:block"></i><p id="q">Quote</p><script>setInterval(function(){q.style.opacity=q.style.opacity==="0.3"?"1":"0.3"},1300)</scr'+'ipt>' : ''}<main><div>One</div><div>Two</div><div>Three</div><div>Four</div></main><footer>Foot</footer>
<script>var cur=0;addEventListener('scroll',function(){var y=scrollY,up=y<cur;cur=y;
document.body.classList.toggle('scrolled',y>60);document.body.classList.toggle('peek',up&&y<400)},{passive:true});</script></body></html>`;

const browser = await launch();
try {
  const run = async (off, seen, moving) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(SITE(seen, moving)); await sleep(300);
    await page.evaluate(() => scrollTo(0, 3000)); await sleep(200); await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
    await scrollSpy(page);
    const out = await page.evaluate(() => ({ rec: document.body.getAttribute('data-pv-spy'), off: document.body.getAttribute('data-preserve-spyoff'), y: scrollY }));
    await page.close(); return out;
  };
  const a = await run();
  assert.ok(a.rec, 'the page body has a switch record');
  const r = JSON.parse(a.rec);
  assert.ok(r.v.includes('scrolled') && !r.v.includes('peek'), 'the record switches "scrolled" and leaves the direction\'s own name alone: ' + a.rec);
  assert.equal(a.off, 'peek', 'the name carried only at the top is noted to be saved off');
  const b = await run('spyTopOnlyNames');
  assert.equal(b.off, null, 'without the rule nothing is noted and the name is saved on (the old behaviour)');
  const c = await run('', true);
  assert.equal(c.off, null, 'a name whose going changes what shows at the top is left as the site has it');
  // Parts that move by themselves at the top (a gliding strip, a quote changing on a timer) do not count as the name's doing.
  const d = await run('', false, true);
  assert.equal(d.off, 'peek', 'with parts moving by themselves the name is still noted to be saved off');
  const e = await run('spyTopOnlyRetry', false, true);
  assert.equal(e.off, null, 'without the retry rule the moving parts keep the name on (the old behaviour)');
  const f = await run('', true, true);
  assert.equal(f.off, null, 'and a name that does change what shows is still left on');
  delete process.env.PRESERVE_OFF;
  console.log('scroll spy top only name: ok');
} finally { await browser.close(); }
